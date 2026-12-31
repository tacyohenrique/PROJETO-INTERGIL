const Hall = require('../models/hall.model');
const fs = require('fs');
const path = require('path');
const { validarEntradaHall } = require('../edicao/validacao-hall');
const { descartarUpload, salvarComUpload } = require('../edicao/upload-compensacao');

exports.getHall = async (req, res) => {
    try {
        const hall = await Hall.find().sort({ ano: -1 });
        res.json(hall);
    } catch (error) {
        res.status(500).json({ message: "Erro ao buscar Hall." });
    }
};

exports.createEntry = async (req, res) => {
    try {
        const validacao = validarEntradaHall(req.body, req.file);
        if (validacao.erro) {
            await descartarUpload(req.file);
            return res.status(400).json({ message: validacao.erro });
        }

        const logo_path = `/arquivos/${req.file.filename}`;
        const novo = await salvarComUpload(req.file, () => Hall.create({ ...validacao.dados, logo_path }));

        res.status(201).json(novo);
    } catch (error) {
        await descartarUpload(req.file).catch(() => {});
        if (error.code === 11000) {
            return res.status(409).json({ message: 'Já existe um campeão cadastrado para esse ano.' });
        }
        if (error.name === 'ValidationError' || error.name === 'CastError') {
            return res.status(400).json({ message: 'Confira o ano, o nome da equipe e os campos opcionais.' });
        }
        console.error('Falha ao salvar campeão no Hall:', error);
        res.status(500).json({ message: 'Não foi possível salvar o campeão agora. Tente novamente.' });
    }
};

exports.deleteEntry = async (req, res) => {
    try {
        const item = await Hall.findById(req.params.id);
        if (!item) return res.status(404).json({ message: "Não encontrado." });

        // Para deletar, precisamos saber o nome real do arquivo
        // O path no banco é "/arquivos/123-FOTO.png", pegamos só o final
        const nomeArquivo = item.logo_path.split('/').pop();

        // O arquivo físico continua na pasta 'uploads'
        const caminhoFisico = path.join(__dirname, '../../uploads', nomeArquivo);

        if (fs.existsSync(caminhoFisico)) {
            fs.unlinkSync(caminhoFisico);
        }

        await Hall.findByIdAndDelete(req.params.id);
        res.json({ message: "Deletado com sucesso." });
    } catch (error) {
        console.error('Falha ao excluir campeão do Hall:', error);
        res.status(500).json({ message: 'Não foi possível excluir o campeão agora. Tente novamente.' });
    }
};
